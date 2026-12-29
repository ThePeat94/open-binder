package collections

import (
	"reflect"
	"testing"
)

func TestReadCSV(t *testing.T) {
	for _, test := range []struct {
		name string
		text string
		want []csvRow
	}{
		{
			"quotes, line breaks in cells, semicolons and a byte order mark",
			"\uFEFFName;Count\r\n\"Fire \"\"Ice\"\"; Co\";2\n\n\"a\nb\";1",
			[]csvRow{{1, []string{"Name", "Count"}}, {2, []string{`Fire "Ice"; Co`, "2"}}, {4, []string{"a\nb", "1"}}},
		},
		{
			"the line that names the separator, as Dragon Shield writes it", "\"sep=,\"\nName\nSol Ring",
			[]csvRow{{2, []string{"Name"}}, {3, []string{"Sol Ring"}}},
		},
		{"tabs", "Name\tCount\nFire, Ice\t1", []csvRow{{1, []string{"Name", "Count"}}, {2, []string{"Fire, Ice", "1"}}}},
		{"empty cells", "a,,b\n , \n,,", []csvRow{{1, []string{"a", "", "b"}}}},
		{"nothing", "", nil},
	} {
		t.Run(test.name, func(t *testing.T) {
			if got := readCSV(test.text); !reflect.DeepEqual(got, test.want) {
				t.Errorf("got %v, want %v", got, test.want)
			}
		})
	}
}
